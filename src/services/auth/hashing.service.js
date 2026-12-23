import bcryptjs from "bcryptjs";

export class HashingService {
    hash(password) {
        return bcryptjs.hashSync(password, parseInt(process.env.NUMOFHASH));
    }

    compare(password, hashedPassword) {
        return bcryptjs.compareSync(password, hashedPassword);
    }
}

export default HashingService;
