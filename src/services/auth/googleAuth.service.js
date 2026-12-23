import { OAuth2Client } from "google-auth-library";

export class GoogleAuthService {
    async verifyIdToken(idToken) {
        const client = new OAuth2Client();
        const ticket = await client.verifyIdToken({
            idToken,
            audience: process.env.CLIENT_ID,
        });
        return ticket.getPayload();
    }
}

export default GoogleAuthService;
