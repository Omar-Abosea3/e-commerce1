import otpGenerator from "otp-generator";

export class OtpService {
    async generate() {
        const OTPCode = await otpGenerator.generate(6, { upperCaseAlphabets: false, specialChars: false });
        return OTPCode;
    }
}

export default OtpService;
