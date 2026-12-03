import * as cheerio from "cheerio";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Body = string | FormData | URLSearchParams | Record<string, string>;

const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 300000;

export class FetchRequest {
  headersList: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:109.0) Gecko/20100101 Firefox/117.0",
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8,application/json, text/javascript, */*; q=0.01",
    "Accept-Language": "en-US,en;q=0.5",
    DNT: "1",
    "Upgrade-Insecure-Requests": "1",
  };

  /** Splits a URL into the pieces the original code derived by hand. */
  private parseTarget(endPoint: string) {
    const url = new URL(endPoint);
    const appName = url.pathname.split("/")[1] ?? "";
    return {
      host: url.host,
      appName,
      origin: `http://${url.host}`,
      referer: `http://${url.host}/${appName}/`,
    };
  }

  private tokenPath(appName: string): string {
    return "token." + appName.replace(":", "-");
  }

  async doFetch(
    endPoint: string,
    body: Body | null | undefined,
    method: Method,
    isIncludeCookie: boolean,
  ): Promise<Response | string> {
    try {
      const { origin, referer, appName } = this.parseTarget(endPoint);

      // Build headers per request so state never leaks between calls
      const headers: Record<string, string> = {
        ...this.headersList,
        Origin: origin,
        Referer: referer,
      };
      if (isIncludeCookie) headers.Cookie = await this.includeCookie(appName);

      const init: RequestInit = {
        method,
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      };

      if (body && method !== "GET") {
        if (body instanceof FormData || body instanceof URLSearchParams) {
          // fetch sets the correct Content-Type (incl. multipart boundary) itself
          init.body = body;
        } else if (typeof body === "string") {
          init.body = body;
          headers["Content-Type"] = "application/x-www-form-urlencoded; charset=UTF-8";
        } else {
          init.body = new URLSearchParams(body);
        }
      }

      const response = await fetch(endPoint, init);
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      return response;
    } catch (error) {
      console.log("Gagal melakukan fetch");
      return String(error);
    }
  }

  async saveToken(appName: string, token: string): Promise<void> {
    await this.saveStringToFile(this.tokenPath(appName), token);
  }

  async saveStringToFile(fileName: string, content: string): Promise<void> {
    await Bun.write(fileName, content);
  }

  /** Returns the stored cookie for the app and puts it on the header list. */
  async includeCookie(appName: string): Promise<string> {
    const token = await this.readFileToString(this.tokenPath(appName));
    this.headersList.Cookie = token;
    return token;
  }

  /** Returns "" if the file doesn't exist (the old version never resolved). */
  async readFileToString(fileName: string): Promise<string> {
    const f = Bun.file(fileName);
    return (await f.exists()) ? f.text() : "";
  }

  /**
   * Logs in, following redirects manually so cookies set along the way are
   * collected (replaces axios-cookiejar-support / tough-cookie).
   */
  async loginAdmin(body: Body, targetURL: string): Promise<string | false> {
    try {
      const { host, origin, referer, appName } = this.parseTarget(targetURL);
      const cookies = new Map<string, string>();

      const collectCookies = (res: Response) => {
        for (const line of res.headers.getSetCookie()) {
          const [pair] = line.split(";");
          // @ts-ignore
          const eq = pair.indexOf("=");
          // @ts-ignore
          if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
        }
      };
      const cookieHeader = () => [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");

      let url = targetURL;
      let method: Method = "POST";
      // @ts-ignore
      let payload: BodyInit | undefined =
        typeof body === "string" || body instanceof FormData || body instanceof URLSearchParams
          ? body
          : new URLSearchParams(body);

      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const headers: Record<string, string> = {
          ...this.headersList,
          Host: host,
          Origin: origin,
          Referer: referer,
        };
        if (typeof payload === "string") headers["Content-Type"] = "application/x-www-form-urlencoded";
        if (cookies.size) headers.Cookie = cookieHeader();

        const res = await fetch(url, {
          method,
          headers,
          body: payload,
          redirect: "manual",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        collectCookies(res);

        const location = res.headers.get("location");
        if (res.status >= 300 && res.status < 400 && location) {
          url = new URL(location, url).toString();
          method = "GET";
          payload = undefined;
          continue;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
        break;
      }

      if (!cookies.size) throw new Error("Server tidak mengirim cookie");

      await this.saveToken(appName, cookieHeader());
      return "Berhasil login dan mendapatkan token";
    } catch (error) {
      console.error("Error logging in:", error);
      return false;
    }
  }

  addHeader(headerName: string, content: string): void {
    this.headersList[headerName] = content;
  }

  async downloadHtmlFile(url: string, body: string): Promise<string[][] | string> {
    try {
      const response = await this.doFetch(url, body, "POST", true);
      if (typeof response === "string") throw new Error(response);

      // No temp file needed: parse the HTML straight from the response
      const $ = cheerio.load(await response.text());
      const rows = $("table").first().find("tr");

      // Skip the header row, return each remaining row as an array of cell texts
      return rows
        .slice(1)
        .map((_, row) => [
          $(row)
            .find("th, td")
            .map((__, cell) => $(cell).text().trim())
            .get(),
        ])
        .get();
    } catch (error) {
      return "Error downloading or parsing HTML:" + error;
    }
  }

  async downloadFile(url: string, body: string, filePath: string): Promise<string | false> {
    try {
      const response = await this.doFetch(url, body, "POST", true);
      if (typeof response === "string") throw new Error("Gagal mendownload file: " + response);

      // Bun streams the Response body straight to disk
      await Bun.write(filePath, response);

      return "Berhasil mendownload file: " + (response.headers.get("content-disposition") ?? "");
    } catch (error) {
      console.error("Error downloading: ", error);
      return false;
    }
  }

  extractTablesFromHtml(htmlString: string): string[][] {
    const $ = cheerio.load(htmlString);
    const allTablesData: string[][] = [];

    $("table").each((_, table) => {
      $(table)
        .find("tr")
        .each((rowIndex, row) => {
          if (rowIndex === 0) return; // skip header row

          const rowData = $(row)
            .find("th, td")
            .map((__, cell) => $(cell).text().replace(/[\t\n]/g, "").trim())
            .get();

          if (rowData.length > 0) allTablesData.push(rowData);
        });
    });

    return allTablesData;
  }
}