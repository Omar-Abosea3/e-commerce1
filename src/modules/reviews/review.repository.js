import reviewModel from "../../../DB/models/reviewModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

export class ReviewRepository extends BaseRepository {
    constructor() {
        super(reviewModel);
    }
}

export default ReviewRepository;
