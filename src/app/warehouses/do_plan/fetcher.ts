import { WarehouseLogin } from "../login";
export interface ItemsInfo { itemId: string, qtyPerBin: number };
import config from "../../../../config.json";
import { formatDateToYYYYMMDD } from "../../../utils/tools";

export class GetDOPlan extends WarehouseLogin {

    private expectedDelivery: { noDO: number, expectedDate: string }[] = [];
    private cacheItemsOnSpreadsheet: ItemsInfo[] = []
    private nextGetItemsOnSpreadsheet = 0;
    private spreadsheetIdItemList = config.warehouseMaster.productMasterSpreadsheetId;
    private rangeItemList = config.warehouseMaster.productMasterRange;

    constructor() {
        super()
    }

    // private async getDO(noDO: number): Promise<getDOResponse[]|undefined> {
    //     const dateNow = new Date().toISOString().slice(0, 10);
    //     const endPoint = this.hostURL + `report/get_list_do?tgl1=${dateNow}&tgl2=${dateNow}&nodo=${noDO}&src=2`;
        
    //     try {
    //         const fetchDO = await this.Fetching.doFetch(endPoint, "", "GET", true);
    //         if(typeof fetchDO === 'string') throw new Error("Gagal Fetch DO");
            
    //         // detect the response url, is there includes login
    //         const urlResponse = new URL(fetchDO.url);
    //         // Convert to lowercase for case-insensitive checking
    //         const urlString = urlResponse.pathname.toLowerCase();
    //         const isLoginPage = urlString === "/warehouse/";
    
    //         if(isLoginPage) {
    //             console.log("Anda belum login")
                
    //             const isLoggedIn = await this.loginToWarehouse()
    //             if(!isLoggedIn) return;

    //             const d = await this.getDO(noDO)
    //             return d;
    //         }
    
    //         if(fetchDO.status !== 200) return;
    //         const textResponse = await fetchDO.json();
    //         return textResponse;
            
    //     } catch (error) {
    //         console.log(error)
    //         return;
    //     }
    // }

    async getListPlanItem( params: GetListPlanItemParams = {} ): Promise<GetListPlanItemResponse> {
        const {
            warehouses = DEFAULT_WAREHOUSES,
            deliveryOrder = 1,
            src = 2,
            baseUrl = config.warehouse_app.url,
            signal,
        } = params;

        const searchParams = new URLSearchParams();

        for (const gd of warehouses) {
            searchParams.append("get_gd[]", String(gd));
        }
        searchParams.set("get_do", String(deliveryOrder));
        searchParams.set("src", String(src));

        const endpoint = `${baseUrl}/warehouse/report/get_list_plan_item?${searchParams.toString()}`;

        const response = await fetch(endpoint, {
            method: "GET",
            headers: {
            accept: "application/json, text/javascript, */*; q=0.01",
            "accept-language": "en-US,en;q=0.7",
            "x-requested-with": "XMLHttpRequest",
            },
            referrer: `${baseUrl}/warehouse/report/plan_item`,
            mode: "cors",
            credentials: "include",
            signal,
        });

        if (!response.ok) {
            throw new Error(`Request failed with status ${response.status} ${response.statusText}`);
        }

        return (await response.json()) as GetListPlanItemResponse;
    }
    
}

interface PlanItem {
  nodo: string;
  nopol: string | null;
  nama_sopir: string | null;
  jeniskendaraan: string;
  gudang: string;
  itemid: string;
  description: string;
  unitid: string;
  qtydo: string;
  inventory_unit: string;
  conv_qty: string;
}

interface GetListPlanItemResponse {
  list: PlanItem[];
}

interface GetListPlanItemParams {
  warehouses?: Array<number | string>; // maps to get_gd[]
  deliveryOrder?: number | string;      // maps to get_do
  src?: number | string;                // maps to src
  baseUrl?: string;                     // e.g. "http://192.168.8.7:8080"
  signal?: AbortSignal;
}

const DEFAULT_WAREHOUSES = [5, 4, 7, 2, 3, 12, 1, 13, 15, 6, 9];