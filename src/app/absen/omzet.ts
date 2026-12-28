import { FetchRequest } from "../../utils/fetch";
import config from "../../../config.json";
import { Spreadsheet } from "../../utils/spreadsheet"

export class OrlasoftSupport {

    private request;
    private urlLogin = "index.php/login/login_process2";
    private urlDownloadDO = "index.php/so2/xlsg";
    private spreadsheetOperation;

    constructor() {
        this.request = new FetchRequest();
        this.spreadsheetOperation = new Spreadsheet();
    }

    private loginToOrlansoftSupport(): Promise<string|false> {
        // GET default cookie
        const endPoint = config.orlansoft2.url + this.urlLogin;
        return this.request.loginAdmin(config.orlansoft2.usernameAndPaswword, endPoint)
    }

    private async createReportOmzet(tanggal_mulai:string, tanggal_akhir:string): Promise<true|Error> {

        try {
            console.log(`Downloading omzet for ${tanggal_mulai} - ${tanggal_akhir}`);
            
            const body = `tgl=${tanggal_mulai}&tgl2=${tanggal_akhir}&xls=1`;
            const endPoint = config.orlansoft2.url + this.urlDownloadDO;
            
            const dataArray = await this.request.downloadHtmlFile(endPoint, body);
            // console.log('Downloaded data length:', dataArray.length, 'First row:', dataArray[0]);
            if(typeof dataArray === 'string' || dataArray.length === 0) {
                throw new Error(`Gagal mengunduh file omzet: ${JSON.stringify(dataArray)}`);
            }
            // eventEmit.emit("message", "Berhasil mendapatkan data DO dengan gudang");
            // remove header if present
            if (dataArray.length > 0) {
                dataArray.shift();
            }
            
            // create date list to pick
            const dateList = [];
            const lastDate = new Date(tanggal_akhir);
            for (let i = 6; i >= 0; i--) {
                const theDate = new Date(lastDate);
                theDate.setDate(theDate.getDate() - i);
                dateList.push(theDate.toISOString().slice(0, 10));
            }
            
            const filteredData = [];
            // filter data and convert to date
            // eventEmit.emit("message", "Filtering data")
            console.log('Raw dataArray length:', dataArray.length);
            for (let val of dataArray) {
                // @ts-ignore
                if (val.length > 23 && dateList.includes(val[23])) {
                    filteredData.push([
                        val[3] || '',
                        val[4] || '',
                        Number(val[6]) || '',
                        val[22] || '',
                        val[23] || '',
                        Number(val[24]) || 0,
                    ]);
                }
            }
            console.log('Filtered data length:', filteredData.length);
            if(filteredData.length === 0) {
                // eventEmit.emit("message", "Tidak ada data DO yang berhasil difilter");
                // eventEmit.emit("message", "close");
                throw new Error("Data omzet filtered === 0");
                
            }
            
            // push data to spreadsheet
            const spreadsheetId = config.orlansoft2.omzetSpreadsheetId;
            const sheetName = "Raw";
            const lastRow = await this.spreadsheetOperation.getLastRow(spreadsheetId, sheetName, "A");
            
            const res = await this.spreadsheetOperation.insertDataToSheet(
                spreadsheetId,
                `${sheetName}!A${lastRow + 1}:F`,
                filteredData
            )
            
            if(res.isSuccess) return true;
            else {    
                throw new Error("Gagal copy data ke spreadsheet: " + res.message);
            }

        } catch (error) {
            console.log(JSON.stringify(error))
            throw error
        }

    }

    async createReportBasedOnOrlansoftSupport(): Promise<true|Error> {

        try {
            // eventEmit.emit("message", "Menjalankan proses create report based on orlansoft support");
            
            const login = await this.loginToOrlansoftSupport();
            
            if(login === false)  {
                throw new Error("Gagal login ke sistem Orlansoft");
            }
            
            const lastDate = new Date();
            lastDate.setDate(lastDate.getDate() - lastDate.getDay());
            
            function formatDate(date: Date): string {
                const d = date.getDate().toString().padStart(2, '0');
                const m = (date.getMonth() + 1).toString().padStart(2, '0');
                const y = date.getFullYear();
                return `${m}/${d}/${y}`;
            }

            const lastDateString = formatDate(lastDate);

            const firstDate = new Date(lastDate);
            firstDate.setDate(lastDate.getDate() - 60);
            const firstDateString = formatDate(firstDate);
            
            const res = await this.createReportOmzet(firstDateString, lastDateString)
            if(res === true) return true;
            throw new Error("res")
            // eventEmit.emit("message", 'close')
        } catch (error) {
            throw error
        }
    }
}