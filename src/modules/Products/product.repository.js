import productModel from "../../../DB/models/productModel.js";
import { BaseRepository } from "../../repositories/base.repository.js";

const populateRelations = [
    {
        path: "categoryId",
        select: 'name image'
    },
    {
        path: "subCategoryId",
        select: 'name image'
    },
    {
        path: "brandId",
        select: 'name logo'
    },
];

export class ProductRepository extends BaseRepository {
    constructor() {
        super(productModel);
    }

    findAllPaginated({ limit, skip }) {
        return this.model
            .find()
            .populate(populateRelations)
            .limit(limit)
            .skip(skip)
            .select('title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount appliedDiscount brandId rate images categoryId subCategoryId');
    }

    findAll() {
        return this.model
            .find()
            .populate(populateRelations)
            .select('title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId rate images categoryId subCategoryId');
    }

    findByIdWithDetails(id) {
        return this.model
            .findById(id)
            .populate([
                {
                    path: 'Reviews'
                },
                {
                    path: 'brandId',
                    select: 'name logo'
                },
                {
                    path: "categoryId",
                    select: 'name image'
                },
                {
                    path: "subCategoryId",
                    select: 'name image'
                }
            ])
            .select('title arTitle desc arDesc slug arSlug colors sizes price appliedDiscount stok priceAfterDiscount brandId rate images categoryId subCategoryId Reviews');
    }

    findByIdAndDeleteWithRelations(id) {
        return this.model
            .findByIdAndDelete(id)
            .populate([
                {
                    path: "categoryId",
                    select: "customId",
                },
                {
                    path: "subCategoryId",
                    select: "customId",
                }
            ]);
    }

    searchProducts(searchKey) {
        return this.model
            .find({
                $or: [
                    { title: { $regex: searchKey, $options: "i" } },
                    { desc: { $regex: searchKey, $options: "i" } },
                ],
            })
            .populate([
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
            ])
            .select('title arTitle desc arDesc slug arSlug colors sizes price appliedDiscount priceAfterDiscount brandId rate images categoryId subCategoryId');
    }

    findForFilter({ includeAppliedDiscount = false } = {}) {
        const select = includeAppliedDiscount
            ? 'title arTitle desc arDesc slug arSlug colors sizes price appliedDiscount priceAfterDiscount brandId rate images categoryId subCategoryId'
            : 'title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId rate images categoryId subCategoryId';
        return this.model
            .find({})
            .populate([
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
            ])
            .select(select);
    }

    searchByText(text) {
        return this.model
            .find({
                $or: [
                    { title: { $regex: text, $options: "i" } },
                    { desc: { $regex: text, $options: "i" } },
                    { arTitle: { $regex: text, $options: "i" } },
                    { arDesc: { $regex: text, $options: "i" } },
                ],
            })
            .populate([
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
            ])
            .select('title arTitle desc arDesc slug arSlug colors sizes price priceAfterDiscount brandId rate images categoryId subCategoryId');
    }

    findOutOfStockByIdsWithRelations(productIds) {
        return this.model
            .find({ $and: [{ _id: { $in: productIds } }, { stok: 0 }] })
            .populate([
                {
                    path: 'brandId',
                    select: 'customId'
                },
                {
                    path: 'categoryId',
                    select: 'customId'
                },
                {
                    path: 'subCategoryId',
                    select: 'customId'
                }
            ]);
    }

    deleteOutOfStockByIds(productIds) {
        return this.model.deleteMany({ $and: [{ _id: { $in: productIds } }, { stok: 0 }] });
    }
}

export default ProductRepository;
