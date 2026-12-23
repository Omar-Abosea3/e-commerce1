import subCategoryModel from "../../../DB/models/subCategoryModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

export class SubCategoryRepository extends BaseRepository {
    constructor() {
        super(subCategoryModel);
    }

    findByIdAndDeleteWithRelations(id) {
        return this.model.findByIdAndDelete(id).populate([
            {
                path: "categoryId",
                select: "customId",
            },
            {
                path: "Brands",
            },
            {
                path: "Products",
                populate: [
                    {
                        path: "categoryId",
                        select: "slug image",
                    },
                    {
                        path: "subCategoryId",
                        select: "slug image",
                    },
                    {
                        path: "brandId",
                        select: "slug logo",
                    },
                ],
            },
        ]);
    }

    findAllWithCategory() {
        return this.model.find().populate([
            {
                path: "categoryId",
                select: "slug image",
            },
        ]);
    }

    findByIdWithRelations(id) {
        return this.model.findById(id).populate([
            {
                path: "categoryId",
                select: "slug image",
            },
            {
                path: "Products",
                populate: [
                    {
                        path: "brandId",
                        select: "name logo",
                    },
                ],
                select: 'title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId appliedDiscount rate images categoryId subCategoryId',
            },
        ]);
    }

    findByNameWithProducts(name) {
        return this.model
            .findOne({ name: { $regex: name, $options: "i" } })
            .populate([
                {
                    path: 'Products',
                    select: 'title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId rate images categoryId subCategoryId',
                    populate: [
                        {
                            path: 'brandId',
                            select: 'name logo'
                        },
                        {
                            path: 'categoryId',
                            select: 'name image'
                        },
                        {
                            path: 'subCategoryId',
                            select: 'name image'
                        }
                    ]
                },
            ]);
    }
}

export default SubCategoryRepository;
