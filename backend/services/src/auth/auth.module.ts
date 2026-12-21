import { Logger, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthService } from "./auth.service";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { LocalStrategy } from "./strategies/local.strategy";
import { CaslModule } from "../casl/casl.module";
import { ApiKeyStrategy } from "./strategies/apikey.strategy";
import { RefreshTokenStrategy } from "./strategies/refresh-token.strategy";
import { UserModule } from "../user/user.module";
import { UtilModule } from "../util/util.module";
import { AsyncOperationsModule } from "../async-operations/async-operations.module";
import { PasswordReset } from "../entities/userPasswordResetToken.entity";
import { assertJwtSecrets } from "./jwt-secrets";
import { parseLifetime } from "../util/lifetime";


@Module({
  imports: [
    UserModule,
    PassportModule,
    UtilModule,
    JwtModule.registerAsync({
      useFactory: async (configService: ConfigService) => {
        // Fail at start-up, not at the first login, when a secret or lifetime is wrong.
        assertJwtSecrets(
          configService.get<string>("jwt.userSecret"),
          configService.get<string>("jwt.refreshSecret")
        );
        parseLifetime(configService.get<string>("jwt.refreshExpiresIn"), "REFRESH_EXPIRES_IN");

        return {
          secret: configService.get<string>("jwt.userSecret"),
          signOptions: {
            expiresIn: parseLifetime(configService.get<string>("jwt.expiresIn"), "EXPIRES_IN"),
          },
          verifyOptions: {
            ignoreExpiration: false,
          },
        };
      },
      inject: [ConfigService],
      imports: undefined,
    }),
    CaslModule,
    AsyncOperationsModule,
  ],
  providers: [
    AuthService,
    LocalStrategy,
    JwtStrategy,
    ApiKeyStrategy,
    RefreshTokenStrategy,
    Logger,
    PasswordReset,
  ],
  exports: [AuthService],
})
export class AuthModule {}
