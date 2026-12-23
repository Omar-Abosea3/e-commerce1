import userModel from "../../../../DB/models/userModel.js";
import { BaseRepository } from "../../../repositories/base.repository.js";

export class UserRepository extends BaseRepository {
    constructor() {
        super(userModel);
    }
}

export default UserRepository;
