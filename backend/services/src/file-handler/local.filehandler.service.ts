import { Injectable } from "@nestjs/common";
import { FileHandlerInterface } from "./filehandler.interface";
import { ConfigService } from "@nestjs/config";
const fs = require("fs").promises;
const fsAync = require("fs");

@Injectable()
export class LocalFileHandlerService implements FileHandlerInterface {

  constructor(
    private configService: ConfigService
  ) {}
  
  public async uploadFile(path: string, content: string): Promise<string> {
    // This must run inside a function marked `async`:
    const parts = path.split("/");
    if (parts.length > 1) {
      const folders = './public/' + parts.slice(0, -1).join("/");
      console.log('Creating folder path:', folders)
      if (!(await fsAync.existsSync(folders))) {
        await fsAync.mkdirSync(folders, { recursive: true });
      }
    }
    await fs.writeFile("./public/" + path, content, 'base64');
    return this.getUrl(path);
  }

  /**
   * The public URL of an already stored file. Nest serves ./public at the
   * backend host, so this is the same address uploadFile hands back - it is
   * derived here rather than duplicated so the two cannot drift.
   */
  public async getUrl(path: string): Promise<string> {
    const baseUrl = this.configService.get<string>("backendHost");
    return baseUrl + "/" + path;
  }
}
