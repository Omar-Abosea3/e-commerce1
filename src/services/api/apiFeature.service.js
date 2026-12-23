// class of filters and pagination .

import paginationFunction from "./pagination.js";

// productModel.find() => ORMQuery.
export class ApiFeatures{
    constructor(ORMQuery , queryData){
        this.ORMQuery = ORMQuery;
        this.queryData = queryData;
    }

    // pagination.
    pagination(){
        const {page , size} = this.queryData;
        const {limit , skip} = paginationFunction({page , size});
        this.ORMQuery.limit(limit).skip(skip);
        return this;
    }


    search(){
        const {searchKey} =this.queryData;
        const search = {
            $or: [
              { title: { $regex: new String(searchKey), $options: "i" } },
              { desc: { $regex: new String(searchKey), $options: "i" } },
              { arTitle: { $regex: new String(searchKey), $options: "i" } },
              { arDesc: { $regex: new String(searchKey), $options: "i" } },
            ],
        }
        this.ORMQuery.find(search);
        return this ;
    }

    //sort.
    sort(){
        this.ORMQuery.sort(this.queryData.sort?.replaceAll(',' , ' '));
        return this;
    }
    // filters.
    filters(){
        const queryInistance = {...this.queryData};
        const excludedKeys = ['sort' , 'select' , 'searchKey' , 'size' , 'page'];
        excludedKeys.forEach((key)=>delete queryInistance[key]);
        const filters = JSON.parse(JSON.stringify(queryInistance).replace(/gt|gte|lt|lte|eq|in|nin|neq|regex/g,
        (match) => `$${match}`));
        this.ORMQuery.find(filters);
        return this
    }
}