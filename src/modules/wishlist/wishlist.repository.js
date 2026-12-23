import wishlistModel from "../../../DB/models/wishlistModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

export class WishlistRepository extends BaseRepository {
    constructor() {
        super(wishlistModel);
    }
}

export default WishlistRepository;
