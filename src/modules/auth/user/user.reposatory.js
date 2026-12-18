import userModel from "../../../../DB/models/userModel.js";

userModel;

export class UserReposatory {
    constructor(){
        this.userModel = userModel;
    }

    async create(userData){
        return this.userModel.create(userData);
    }

    async update(validator , newData){
        return this.userModel.findOneAndUpdate(validator ,  newData , {new:true});
    }

    async findOne(validator){
        return this.userModel.findOne(validator)
    }

    async find(queryFilter = {} ){
        return this.userModel.find(queryFilter);
    };

    async deleteOne(validator){
        return this.userModel.findOneAndDelete(validator);
    };

    async deleteMany(validator){
        return this.userModel.deleteMany(validator);
    }
    async save(userDocument){
        return userDocument.save();
    } 
}