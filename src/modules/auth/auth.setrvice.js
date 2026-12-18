import { UserReposatory } from "./user/user.reposatory"

export class AuthService{
    constructor(){
        this.repo = new UserReposatory();
    }

    

}