import { CloudinaryOperations } from "../../../services/cloudinary/cloudinary.service.js";
import { UserReposatory } from "./user.reposatory.js";

export class UserService {
  constructor() {
    this.repo = new UserReposatory();
    this.cloudinaryOperations = new CloudinaryOperations();
  }

  async addProfilePicture(req , res) {
    const user = await this.repo.findOne({ _id: req.user._id });
    const data = await this.cloudinaryOperations.uplaodImages(user , req , "Users");
    if(data.customId) user.customId = data.customId;
    user.profile_pic = data.profile_pic;
    const savedUser = await this.repo.save(user);
    return res.status(200).json({ message: "done", savedUser });
  }

  async getAllUsers(res){
    const users = await this.repo.find();
      if (users.length == 0) {
        return next(new Error("no users found" , { cause: 403 }));
      }
      return res.status(200).json({ message: "success", users });
  }

  async deleteMyAccount(req , res){
    const deletedUser = await this.repo.deleteOne({_id:req.user._id});
    await this.cloudinaryOperations.deleteImage(req , "Users" , deletedUser)
  }

}
