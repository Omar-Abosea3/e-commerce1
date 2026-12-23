import { nanoid } from "nanoid";
import { AppError } from "../../core/index.js";
import { UserRepository } from "./user/user.repository.js";
import { EmailService } from "../../services/email/email.service.js";
import { OtpService } from "../../services/otp/otp.service.js";
import { HashingService } from "../../services/auth/hashing.service.js";
import { TokenService } from "../../services/auth/token.service.js";
import { GoogleAuthService } from "../../services/auth/googleAuth.service.js";

export class AuthService {
  constructor() {
    this.userRepository = new UserRepository();
    this.emailService = new EmailService();
    this.otpService = new OtpService();
    this.hashingService = new HashingService();
    this.tokenService = new TokenService();
    this.googleAuthService = new GoogleAuthService();
  }
  // 1 signup endpoint
  async signUp(req) {
    const { firstName, lastName, email, password, phone, age, gender, role } =
      req.body;
    const findUser = await this.userRepository.findOne({
      $or: [{ email }, { phone }],
    });
    if (findUser) {
      throw new AppError(
        "Email already exists or have the same phone number",
        409,
      );
    }
    const userName = firstName + " " + lastName;
    const hashPassword = this.hashingService.hash(password);
    const user = await this.userRepository.create({
      firstName,
      lastName,
      userName,
      email,
      password: hashPassword,
      phone,
      age,
      gender,
      role,
    });
    return await this.generateVerificationTokenAndSendEmail(req, user);
  }
  // 2 verify account endpoint
  async verifyAccountByToken(req) {
    const { token } = req.params;
    const foundedUser = await this.userRepository.findOne({
      tokens: { $in: [token] },
    });
    if (!foundedUser)
      throw new AppError(
        "this user not found or already confirmed",
        404,
      );
    if (foundedUser.isConfirmEmail)
      throw new AppError("user already verified", 400);
    try {
      this.tokenService.verify(token, process.env.TOKEN_SECRET);
      foundedUser.tokens = [];
      return await this.signInCredintiealsCreated(foundedUser);
    } catch (error) {
      return await this.generateVerificationTokenAndSendEmail(req, foundedUser);
    }
  }
  // helper method that generate or regenerate verification user token and send email
  async generateVerificationTokenAndSendEmail(req, user) {
    const token = this.tokenService.sign(
      { email: user.email, id: user._id },
      process.env.TOKEN_SECRET,
      { expiresIn: "15m" },
    );
    user.tokens = [token];
    await user.save();
    this.emailService.sendEmail({
      to: user.email,
      subject: "e-commerce email verification",
      text: `success signUp , please virefy your email with the following link :`,
      html: `<a href="${req.protocol}://${req.get("host")}/auth/${token}">Verify Your Account from this link</a>`,
    });
    return { statusCode: 200, data: { message: "success", user } };
  }
  // 3 generate OTP endpoint
  async generateOTP(req) {
    const { email } = req.body;
    const user = await this.userRepository.findOne({ email });
    if (!user) {
      throw new AppError("this user is not found", 404);
    }
    const OTP = await this.otpService.generate();
    user.OTP = OTP;
    await this.userRepository.save(user);
    this.emailService.sendEmail({
      to: user.email,
      subject: "e-commerce",
      text: `your OTP code is ${OTP}`,
    });
    return {
      statusCode: 201,
      data: {
        message: "email founded and your OTP is generated",
        userId: user._id,
      },
    };
  }
  // 4 unsubscribe Endpoint
  async unsubscribeEmail(req) {
    const { OTP, id } = req.body;
    if ((await this.userRepository.findById(id)).isConfirmEmail) {
      throw new AppError(
        "you are already confirmed , if you want to delete your account enter to your personal setting",
        400,
      );
    }
    const user = await this.userRepository.deleteOne({ _id: id, OTP });
    if (!user) {
      throw new AppError("invalid OTP", 404);
    }
    return { statusCode: 200, data: { message: "success" } };
  }
  // 5 reset password endpoint
  async resetPassword(req) {
    const { id } = req.params;
    const { password, OTP } = req.body;
    const user = await this.userRepository.findOne({ _id: id, OTP });
    if (!user) {
      throw new AppError(
        "this user is not found or not have this OTP Code",
        404,
      );
    }
    const hashPassword = this.hashingService.hash(password);
    user.password = hashPassword;
    user.OTP = null;
    await this.userRepository.save(user);
    return await this.signInCredintiealsCreated(user);
  }
  // create user credintials helper
  async signInCredintiealsCreated(user) {
    const token = this.tokenService.sign(
      { email: user.email, id: user._id, isLoggedIn: true, role: user.role },
      process.env.TOKEN_SECRET,
      { expiresIn: "24h" },
    );
    user.tokens.push(token);
    user.status = "online";
    user.isConfirmEmail = true;
    user.isLoggedIn = true;
    await this.userRepository.save(user);
    const bearerToken = process.env.BEARERKEY + token;
    return { statusCode: 200, data: { message: "success", user, bearerToken } };
  }
  // user checks helper
  userChecks(user) {
    if (!user) {
      throw new AppError("user dosn’t exists", 404);
    }
    if (user.isDeleted) {
      throw new AppError("this account has been deleted", 400);
    }
    if (!user.isConfirmEmail) {
      throw new AppError("you must confirm new account first", 400);
    }
  }
  // 6 signin endpoint
  async signIn(req) {
    const { email, password } = req.body;
    const user = await this.userRepository.findOneAndUpdate(
      { email },
      { isLoggedIn: true },
      { new: true },
    );
    this.userChecks(user);
    const hashPassword = this.hashingService.compare(password, user.password);
    if (!hashPassword) {
      throw new AppError("in-valid user data", 400);
    }
    return await this.signInCredintiealsCreated(user);
  }
  // 7 signin with google
  async signUpOrLoginWithGmail(req) {
    const { idToken } = req.body;
    const { email_verified, name, lastName, firstName, email } =
      await this.googleAuthService.verifyIdToken(idToken);
    if (!email_verified) {
      throw new AppError("invalid email", 400);
    }
    // login.
    const user = await this.userRepository.findOne({
      email,
      provider: "GOOGLE",
    });
    if (user) {
      const token = this.tokenService.sign(
        { email, id: user._id, isLoggedIn: true },
        process.env.TOKEN_SECRET,
        { expiresIn: "24h" },
      );
      const userUpdated = await this.userRepository.findOneAndUpdate(
        { email },
        {
          token,
          status: "online",
          isLoggedIn: true,
        },
        { new: true },
      );
      const bearerToken = process.env.BEARERKEY + token;
      return {
        statusCode: 201,
        data: { message: "login done", userUpdated, bearerToken },
      };
    }

    // signUp
    const userObject = {
      firstName,
      lastName,
      userName: name,
      email,
      password: nanoid(6),
      provider: "GOOGLE",
      isConfirmEmail: true,
      phone: " ",
      role: "User",
    };
    const newUser = await this.userRepository.create(userObject);
    return await this.signInCredintiealsCreated(newUser);
  }
}

export default AuthService;
