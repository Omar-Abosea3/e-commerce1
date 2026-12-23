import orderModel from "../../../DB/models/orderModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

export class OrderRepository extends BaseRepository {
    constructor() {
        super(orderModel);
    }
}

export default OrderRepository;
