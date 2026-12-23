import couponModel from "../../../DB/models/couponModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

export class CouponRepository extends BaseRepository {
    constructor() {
        super(couponModel);
    }
}

export default CouponRepository;
