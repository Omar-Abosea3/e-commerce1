import logger from "../config/logger.js";
import { UserRepository } from "../modules/auth/user/user.repository.js";
import { TokenService } from "../services/auth/token.service.js";

const userRepository = new UserRepository();
const tokenService = new TokenService();

const authentication = (roles) => {
  return async (req, res, next) => {
    try {
      const { bearertoken } = req.headers;
      if (!bearertoken) {
        return next(new Error("not authenticated user", { cause: 400 }));
      }
      const bearerLength = process.env.BEARERKEY.length;
      const token = bearertoken.slice(bearerLength);
      try {
        const decoded = tokenService.verify(token, process.env.TOKEN_SECRET);
        const user = await userRepository.findById(decoded.id);
        if (!user) {
          return next(new Error("not founded user", { cause: 404 }));
        }
        if(!roles.includes(user.role)){
          return next(new Error('unAuthorized to access this api' , {cause:401}));
        }
        req.user = user;
        next();
      } catch (error) {
        logger.debug({ err: error }, "Token verification failed");
        if (error == "TokenExpiredError: jwt expired") {
          // searching for user by expired token that have been stored in data base .
          const findUser = await userRepository.findOne({ tokens: {$in:[token]} });
          if (!findUser) {
            return next(new Error("wrong token", { cause: 404 }));
          }
          // generate new token .
          const refreshedToken = tokenService.sign(
            { email: findUser.email, id: findUser._id, isLoggedIn: true },
            process.env.TOKEN_SECRET,
            { expiresIn: "23h" }
          );
          if (!refreshedToken) {
            return next(
              new Error("token generation fail, payload canot be empty", {
                cause: 400,
              })
            );
          }
          // store new token in data base .
          findUser.tokens.push(refreshedToken);
          await userRepository.save(findUser);
          return res
            .status(200)
            .json({ message: "token refreshed", refreshedToken });
        }
        return next(new Error("invalid Token", { cause: 400 }));
      }
    } catch (error) {
      logger.error({ err: error }, "Error in authentication middleware");
      return next(new Error("error in auth", { cause: 500 }));
    }
  };
};

export default authentication;
