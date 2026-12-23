// class of filters and pagination .

export const paginationFunction = ({ page = 1, size = 10 } = {}) => {
    const limit = Math.max(size, 1); // ensure size is at least 1
    const skip = (Math.max(page, 1) - 1) * limit; // ensure page is at least 1
    return { limit, skip };
};

// productModel.find() => mongooseQuery.
export class ApiFeatures {
    constructor(mongooseQuery, queryData) {
        this.mongooseQuery = mongooseQuery;
        this.queryData = queryData;
    }

    // pagination.
    pagination() {
        const { page, size } = this.queryData;
        const { limit, skip } = paginationFunction({ page, size });
        this.mongooseQuery.limit(limit).skip(skip);
        return this;
    }

    search() {
        const { searchKey } = this.queryData;
        const search = {
            $or: [
                { title: { $regex: new String(searchKey), $options: "i" } },
                { desc: { $regex: new String(searchKey), $options: "i" } },
                { arTitle: { $regex: new String(searchKey), $options: "i" } },
                { arDesc: { $regex: new String(searchKey), $options: "i" } },
            ],
        };
        this.mongooseQuery.find(search);
        return this;
    }

    // sort.
    sort() {
        this.mongooseQuery.sort(this.queryData.sort?.replaceAll(",", " "));
        return this;
    }

    // filters.
    filters() {
        const queryInistance = { ...this.queryData };
        const excludedKeys = ["sort", "select", "searchKey", "size", "page"];
        excludedKeys.forEach((key) => delete queryInistance[key]);
        const filters = JSON.parse(
            JSON.stringify(queryInistance).replace(
                /gt|gte|lt|lte|eq|in|nin|neq|regex/g,
                (match) => `$${match}`
            )
        );
        this.mongooseQuery.find(filters);
        return this;
    }
}

export default ApiFeatures;
