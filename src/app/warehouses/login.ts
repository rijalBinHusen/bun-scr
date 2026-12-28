import config from "../../../config.json"
import { FetchRequest } from "../../utils/fetch";

export class WarehouseLogin {

    protected hostURL = config.warehouse_app.usernameAndPassword
    private lastLogin = 0;
    protected Fetching = new FetchRequest();


    protected async loginToWarehouse() {
        console.log("Logging in")
        
        const currentTime = new Date().getTime();
        const isLoggedInlessThan20Minutes = (currentTime - this.lastLogin) < (1000 * 60 * 20);

        if(isLoggedInlessThan20Minutes) return false;

        const endPoint = this.hostURL + "auth/login";
        await this.Fetching.loginAdmin({
                "username": "rizal", 
                "password": "12345" 
            }, endPoint);
        
        this.lastLogin = currentTime;
        return true;
    }

    protected async saveToLocalStorage(filename: string, content: string) {
        await this.Fetching.saveStringToFile(filename, content)
    }

    protected readLocalStorage(filename: string) {
        return this.Fetching.readFileToString(filename)
    }

    // async getData() {
    //     const endPoint = this.hostURL + "report/get_list_do?tgl1=2025-12-12&tgl2=2025-12-12&nodo=25121263&src=2"
    //     const g = await this.Fetching.doFetch(endPoint, "", "GET", true);
    //     console.log(g)
    // }
}