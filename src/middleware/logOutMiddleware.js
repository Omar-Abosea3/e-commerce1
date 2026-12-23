import { UserRepository } from "../modules/auth/user/user.repository.js";
import { AppError, asyncHandler } from "../core/index.js";

const userRepository = new UserRepository();

const logOutMiddleware = asyncHandler(async (req, res, next) => {
    const user = await userRepository.findById(req.user._id);
    if(!user.isLoggedIn || user.status == 'offline'){
        throw new AppError('this user has been logedOut', 400);
    }
    next();
});

export default logOutMiddleware;
