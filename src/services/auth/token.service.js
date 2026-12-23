import jwt from "jsonwebtoken";

export class TokenService {
    sign(payload, secret = process.env.TOKEN_SECRET, options) {
        return jwt.sign(payload, secret, options);
    }

    verify(token, secret = process.env.TOKEN_SECRET) {
        return jwt.verify(token, secret);
    }
}

export default TokenService;
