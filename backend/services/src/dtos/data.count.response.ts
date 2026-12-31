export class DataCountResponseDto {
  stats: any;
  lastUpdate: number;
  year?: number | string;

  constructor(stats: any, lastUpdate: number, year?: number | string) {
    this.stats = stats;
    this.lastUpdate = lastUpdate;
    this.year = year;
  }
}
