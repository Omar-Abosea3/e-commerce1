import cartModel from "../../../DB/models/cartModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

export class CartRepository extends BaseRepository {
    constructor() {
        super(cartModel);
    }

    findOneLean(validator) {
        return this.model.findOne(validator).lean();
    }
}

export default CartRepository;
