import categoryModel from "../../../DB/models/categoryModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

export class CategoryRepository extends BaseRepository {
    constructor() {
        super(categoryModel);
    }

    findByIdAndDeleteWithSubCategories(id) {
        return this.model.findByIdAndDelete(id).populate([
            {
                path: "subCategories",
            },
        ]);
    }

    findByIdWithRelations(id) {
        return this.model.findById(id).populate([
            {
                path: "subCategories",
            },
            {
                path: "Products",
                populate: [
                    {
                        path: "subCategoryId",
                        select: "slug image",
                    },
                    {
                        path: "brandId",
                        select: "slug logo",
                    },
                ],
                select: 'title arTitle appliedDiscount desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId rate images categoryId subCategoryId',
            },
        ]);
    }
}

export default CategoryRepository;
