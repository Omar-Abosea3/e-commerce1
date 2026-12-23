import brandModel from "../../../DB/models/brandModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

export class BrandRepository extends BaseRepository {
    constructor() {
        super(brandModel);
    }

    findByIdWithProducts(id) {
        return this.model
            .findById(id)
            .populate([
                {
                    path: "Products",
                    select: 'title desc arTitle arDesc colors appliedDiscount sizes price priceAfterDiscount brandId rate images categoryId subCategoryId'
                },
            ])
            .select('name slug logo subCategoryId categoryId');
    }
}

export default BrandRepository;
