export class BaseRepository {
    constructor(model) {
        this.model = model;
    }

    create(data) {
        return this.model.create(data);
    }

    find(filter = {}) {
        return this.model.find(filter);
    }

    findOne(validator) {
        return this.model.findOne(validator);
    }

    findById(id, projection) {
        return this.model.findById(id, projection);
    }

    update(validator, newData, options = { new: true }) {
        return this.model.findOneAndUpdate(validator, newData, options);
    }

    findOneAndUpdate(validator, newData, options = { new: true }) {
        return this.model.findOneAndUpdate(validator, newData, options);
    }

    findByIdAndUpdate(id, newData, options = { new: true }) {
        return this.model.findByIdAndUpdate(id, newData, options);
    }

    deleteOne(validator) {
        return this.model.findOneAndDelete(validator);
    }

    deleteById(id) {
        return this.model.deleteOne({ _id: id });
    }

    findOneAndDelete(validator) {
        return this.model.findOneAndDelete(validator);
    }

    findByIdAndDelete(id) {
        return this.model.findByIdAndDelete(id);
    }

    deleteMany(validator) {
        return this.model.deleteMany(validator);
    }

    countDocuments(filter = {}) {
        return this.model.countDocuments(filter);
    }

    aggregate(pipeline = []) {
        return this.model.aggregate(pipeline);
    }

    save(document) {
        return document.save();
    }
}

export default BaseRepository;
