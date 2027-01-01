import { HttpException, HttpStatus, Injectable, Logger } from "@nestjs/common";
import e from "express";
import { QueryDto } from "../dtos/query.dto";
import { ConfigService } from "@nestjs/config";
import { I18nService } from "nestjs-i18n";
import { ColumnType, EntityManager, EntityMetadata, ObjectLiteral } from "typeorm";
import { SubpathDto } from "../dtos/subpath.dto";
import { User } from "../entities/user.entity";
import { Sector } from "../enums/sector.enum";
import { ValidateEntity } from "../enums/user.enum";
import { Role } from "../casl/role.enum";
import { FilterEntry } from "../dtos/filter.entry";
import { SortEntry } from "../dtos/sort.entry";

export interface SqlCondition {
  sql: string;
  parameters: ObjectLiteral;
}

const QUERY_OPERATORS = [
  "=", "!=", "<>", "<", "<=", ">", ">=", "LIKE", "ILIKE", "IN", "ANY", "IS", "IS NOT",
];
const QUERY_KEY_FUNCTIONS = ["LOWER", "UPPER"];
const NUMERIC_COLUMN_TYPES: ColumnType[] = [
  Number, "int", "integer", "smallint", "bigint", "decimal", "numeric", "float", "real",
  "double precision",
];
const MAX_INT = 2147483647;

/** The columns a request may name, with their database types. */
type QueryableColumns = Map<string, ColumnType>;

@Injectable()
export class HelperService {
  constructor(
    private configService: ConfigService,
    private i18n: I18nService
  ) {}
  
  private isLower(key: string) {
    if (
      [
        "email",
        "name",
        "companyName",
        "taxId",
        "country",
        "title",
        "externalId",
        "serialNo",
        "programmeTitle",
        "programmeName",
        "id",
        "actionId",
        "programmeId",
        "projectId",
        "activityId",
        "supportId",
      ].includes(key)
    )
      return true;
  }

  public generateRandomPassword() {
    var pass = "";
    var str =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ" + "abcdefghijklmnopqrstuvwxyz0123456789@";

    for (let i = 1; i <= 8; i++) {
      var char = Math.floor(Math.random() * str.length + 1);

      pass += str.charAt(char);
    }

    return pass;
  }

  public formatReqMessagesString(langTag: string, vargs: any[]) {
    const str: any = this.i18n.t(langTag);
    const parts: any = str.split("{}");
    let insertAt = 1;
    for (const arg of vargs) {
      parts.splice(insertAt, 0, arg);
      insertAt += 2;
    }
    return parts.join("");
  }

  private isQueryDto(obj) {
    if (
      obj &&
      typeof obj === "object" &&
      (obj["filterAnd"] || obj["filterOr"])
    ) {
      return true;
    }
    return false;
  }

  /**
   * Builds the WHERE clause of a list query. Field names, operators and functions are checked
   * against what is allowed, and every value is returned as a bound parameter, so nothing from
   * the request is read as SQL. extraSQL is trusted: it is the server-built permission condition.
   */
  public generateWhereSQL(
    query: QueryDto,
    extraSQL: string,
    table: string,
    metadata: EntityMetadata
  ): SqlCondition {
    const parameters: ObjectLiteral = {};
    let sql = this.generateFilterSQL(query, table, this.getQueryableColumns(metadata), parameters);

    if (sql != "") {
      if (extraSQL) {
        sql = `(${sql}) and (${extraSQL})`;
      }
    } else if (extraSQL) {
      sql = extraSQL;
    }

    return { sql, parameters };
  }

  /** The column and direction of a list query, checked because neither can be a bound parameter. */
  public generateOrderBy(
    sort: SortEntry,
    table: string,
    defaultKey: string,
    metadata: EntityMetadata
  ): { column: string; order: "ASC" | "DESC" } {
    const key = sort?.key || defaultKey;
    if (sort?.key && !this.getQueryableColumns(metadata).has(key)) {
      this.throwInvalidQuery("common.invalidQueryField", key);
    }

    const order = String(sort?.order || "DESC").toUpperCase();
    if (order !== "ASC" && order !== "DESC") {
      this.throwInvalidQuery("common.invalidQuerySortOrder", sort.order);
    }

    return { column: `${table}."${key}"`, order: order as "ASC" | "DESC" };
  }

  /** Columns a request may filter or sort on. Hidden columns (password, apiKey) are left out. */
  private getQueryableColumns(metadata: EntityMetadata): QueryableColumns {
    return new Map(
      metadata.columns
        .filter((column) => column.isSelect)
        .map((column) => [column.databaseName, column.type])
    );
  }

  private generateFilterSQL(
    query: QueryDto,
    table: string,
    columns: QueryableColumns,
    parameters: ObjectLiteral
  ): string {
    const join = (entries: FilterEntry[], separator: string) =>
      entries
        .map((entry) => this.generateEntrySQL(entry, table, columns, parameters))
        .join(separator);

    const andSQL = query.filterAnd ? join(query.filterAnd, " and ") : "";
    const orSQL = query.filterOr ? join(query.filterOr, " or ") : "";

    if (andSQL != "" && orSQL != "") {
      return `(${andSQL}) and (${orSQL})`;
    }
    return andSQL || orSQL;
  }

  private generateEntrySQL(
    entry: FilterEntry,
    table: string,
    columns: QueryableColumns,
    parameters: ObjectLiteral
  ): string {
    if (this.isQueryDto(entry?.value)) {
      return `(${this.generateFilterSQL(entry.value, table, columns, parameters)})`;
    }

    const operator = String(entry?.operation).trim().toUpperCase().replace(/\s+/g, " ");
    if (!QUERY_OPERATORS.includes(operator)) {
      this.throwInvalidQuery("common.invalidQueryOperator", entry?.operation);
    }

    const column = this.prepareKey(entry.key, table, columns, parameters);
    const value = entry.value;
    const isNull = value === null || value === "NULL";
    const isNumericColumn = NUMERIC_COLUMN_TYPES.includes(columns.get(entry.key));

    if ((operator === "IS" || operator === "IS NOT") && !isNull) {
      this.throwInvalidQuery("common.invalidQueryValue", entry.key);
    }

    if (operator === "ANY") {
      if (Array.isArray(value)) {
        this.throwInvalidQuery("common.invalidQueryValue", entry.key);
      }
      return `${this.prepareValue(entry, value, parameters, isNumericColumn)} = ANY(${column})`;
    }

    let keyFunction: string;
    if (entry.keyOperation) {
      keyFunction = String(entry.keyOperation).toUpperCase();
      if (!QUERY_KEY_FUNCTIONS.includes(keyFunction)) {
        this.throwInvalidQuery("common.invalidQueryOperator", entry.keyOperation);
      }
    } else if (this.isLower(entry.key) && typeof value === "string") {
      keyFunction = "LOWER";
    }

    const key = keyFunction ? `${keyFunction}(${column})` : column;
    const boundValue = this.prepareValue(entry, value, parameters, isNumericColumn, keyFunction);
    return `${key} ${operator} ${boundValue}`;
  }

  private prepareKey(
    key: string,
    table: string,
    columns: QueryableColumns,
    parameters: ObjectLiteral
  ): string {
    // "column->>field" reads one field of a JSON column; the field name is bound like a value.
    const [column, jsonField, ...rest] = typeof key === "string" ? key.split("->>") : [];
    if (!columns.has(column) || rest.length > 0) {
      this.throwInvalidQuery("common.invalidQueryField", key);
    }

    const sql = `${table ? table + "." : ""}"${column}"`;
    return jsonField === undefined ? sql : `${sql}->>${this.bind(jsonField, parameters)}`;
  }

  private prepareValue(
    entry: FilterEntry,
    value: any,
    parameters: ObjectLiteral,
    isNumericColumn: boolean,
    stringFunction?: string
  ): string {
    if (value === null || value === "NULL") {
      return "NULL";
    }

    const isScalar = (item: any) => ["string", "number", "boolean"].includes(typeof item);
    if (Array.isArray(value) && value.every(isScalar)) {
      // "IN ()" is a syntax error; an empty list matches nothing.
      if (value.length === 0) {
        return "(NULL)";
      }
      return `(:...${this.addParameter(value, parameters)})`;
    }
    if (!isScalar(value)) {
      this.throwInvalidQuery("common.invalidQueryValue", entry.key);
    }

    const bound = this.bind(value, parameters);
    // A bound number is read as the column's type, so a decimal or a very large number on a
    // whole-number column is rejected unless it is cast. Other integers are left as they are,
    // to keep the column's index usable.
    const isPlainInteger = Number.isInteger(value) && Math.abs(value as number) <= MAX_INT;
    if (isNumericColumn && typeof value === "number" && !isPlainInteger) {
      return `CAST(${bound} AS numeric)`;
    }
    return stringFunction && typeof value === "string" ? `${stringFunction}(${bound})` : bound;
  }

  private bind(value: any, parameters: ObjectLiteral): string {
    return `:${this.addParameter(value, parameters)}`;
  }

  private addParameter(value: any, parameters: ObjectLiteral): string {
    const name = `queryFilter${Object.keys(parameters).length}`;
    parameters[name] = value;
    return name;
  }

  private throwInvalidQuery(messageKey: string, detail: any): never {
    throw new HttpException(
      this.formatReqMessagesString(messageKey, [String(detail)]),
      HttpStatus.BAD_REQUEST
    );
  }

  public parseMongoQueryToSQL(mongoQuery, isNot = false, key = undefined) {
    return this.parseMongoQueryToSQLWithTable(
      undefined,
      mongoQuery,
      isNot,
      key
    );
  }

  public parseMongoQueryToSQLWithTable(
    table,
    mongoQuery,
    isNot = false,
    key = undefined
  ) {
    let final = undefined;
    for (let operator in mongoQuery) {
      if (operator.startsWith("$")) {
        if (operator == "$and" || operator == "$or") {
          const val = mongoQuery[operator]
            .map((st) => this.parseMongoQueryToSQLWithTable(table, st))
            .join(` ${operator.replace("$", "")} `);
          final = final == undefined ? val : `${final} and ${val}`;
        } else if (operator == "$not") {
          return this.parseMongoQueryToSQLWithTable(
            table,
            mongoQuery["$not"],
            !isNot
          );
        } else if (operator == "$eq") {
          const value =
            typeof mongoQuery["$eq"] === "number"
              ? String(mongoQuery["$eq"])
              : `'${mongoQuery["$eq"]}'`;
          return `${table ? table + "." : ""}"${key}" ${
            isNot ? "!=" : "="
          } ${value}`;
        } else if (operator == "$ne") {
          const value =
            typeof mongoQuery["$ne"] === "number"
              ? String(mongoQuery["$ne"])
              : `'${mongoQuery["$ne"]}'`;
          return `${table ? table + "." : ""}"${key}" ${
            isNot ? "=" : "!="
          } ${value}`;
        } else if (operator == "$in") {
          const value = `('${mongoQuery["$in"].join("', '")}')`;
          return `${table ? table + "." : ""}"${key}" ${
            isNot ? " NOT IN " : " IN "
          } ${value}`;
        } else if (operator == "$elemMatch") {
          return `'${mongoQuery["$elemMatch"]["$eq"]}' ${
            isNot ? " <> ANY " : " = "
          }(${table ? table + "." : ""}"${key}")`;
        } else if (operator == "$exists") {
					const value = mongoQuery["$exists"]
          return `${table ? table + "." : ""}"${key}" ${
            value ? "IS NOT NULL" : "IS NULL"
          }`;
        }
      } else {
        return this.parseMongoQueryToSQLWithTable(
          table,
          mongoQuery[operator],
          isNot,
          operator
        );
      }
    }
    return final;
  }

	/**
	 * Brings the report views up to date. A save that calls this after its transaction has committed
	 * must not be reported as failed (the user would save it a second time), so the failure is only
	 * logged. Inside a transaction it is thrown, so that the save is rolled back and reported.
	 */
	public async refreshMaterializedViews(entityManager: EntityManager) {
		try {
			await this.runViewRefresh(entityManager);
		} catch (error) {
			if (entityManager.queryRunner?.isTransactionActive) {
				throw error;
			}
			Logger.error(`Refreshing the report views failed: ${error?.message ?? error}`, error?.stack, HelperService.name);
		}
	}

	private async runViewRefresh(entityManager: EntityManager) {
    await entityManager.query(`
                              UPDATE support
                              SET sector = activity.sector::VARCHAR
                              FROM activity
                              WHERE support."activityId" = activity."activityId";`);
    await entityManager.query('REFRESH MATERIALIZED VIEW CONCURRENTLY activity_view_entity;');
		await entityManager.query('REFRESH MATERIALIZED VIEW CONCURRENTLY project_view_entity;');
		await entityManager.query('REFRESH MATERIALIZED VIEW CONCURRENTLY programme_view_entity;');
		await entityManager.query('REFRESH MATERIALIZED VIEW CONCURRENTLY action_view_entity;');
		await entityManager.query('REFRESH MATERIALIZED VIEW CONCURRENTLY report_five_view_entity;');
		await entityManager.query('REFRESH MATERIALIZED VIEW CONCURRENTLY combined_ghg_reduction_view_entity;');
	}

  public getEmailTemplateMessage(template: string, data, isSubject: boolean) :string {
      if (template == undefined) {
          return template;
      }
      for (const key in data) {
          if (data.hasOwnProperty(key)) {
              var find = `{{${key}}}`;
              var re = new RegExp(find, 'g');
              // A function, so that "$" in a value is not read as a replacement pattern.
              template = template.replace(re, () => data[key]);
          }
      }

      if(isSubject) {
        return `${this.configService.get("email.getemailprefix")} National Climate Transparency Platform: ${template}`;
      } else {
        return template;
      } 
  }

  public roundToTwoDecimals(value: number): number {
    return parseFloat(value.toFixed(2));
  }

  /** ltree, startLevel and traverseDepth come from the server; match comes from the request. */
  public generateSubPathSQL(query: SubpathDto): SqlCondition {
    return {
      sql: `subpath(${query.ltree}, ${query.startLevel}, ${query.traverseDepth})::text = :subPathMatch`,
      parameters: { subPathMatch: query.match },
    };
  }

  public doesUserHaveSectorPermission(user: User, sectorScope: Sector) {
    let can: boolean = true;
    if (user.sector && user.sector.length > 0 && sectorScope) {
      if (!user.sector.includes(sectorScope)) {
        can = false
      }
    }
    return can;
  }

  public doesUserHaveValidatePermission(user: User) {
    if (user.validatePermission===ValidateEntity.CANNOT) {
      throw new HttpException(
        this.formatReqMessagesString(
          "common.permissionDeniedForValidate",
          [],
        ),
        HttpStatus.FORBIDDEN
      );
    }
  }

  public isValidYear(yearStr: string): boolean {
    const yearRegex = /^\d{4}$/;

    if (yearRegex.test(yearStr)) {
        const year = parseInt(yearStr, 10);
        if (year >= 1000 && year <= 9999) {
            return true;
        }
    }
    return false;
  }

}
