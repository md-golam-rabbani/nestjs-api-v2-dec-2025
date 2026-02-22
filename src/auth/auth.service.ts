import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { SignupDto } from './dto/request/signup.dto';
import { LoginDto } from './dto/request/login.dto';
import { RefreshTokenDto } from './dto/request/refresh-token.dto';
import { AuthResponseDto } from './dto/response/auth-response.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import { UsersRepository } from '../users/users.repository';
import { User } from '../users/entities/user.entity';

interface CreateUserWithPasswordDto {
  email: string;
  password: string;
  firstName: string;
  lastName?: string;
  phone: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private async hashPassword(password: string): Promise<string> {
    const saltRounds = 10;
    return bcrypt.hash(password, saltRounds);
  }

  private async validatePassword(
    password: string,
    hashedPassword: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
  }

  private async hashRefreshToken(refreshToken: string): Promise<string> {
    const saltRounds = 10;
    return bcrypt.hash(refreshToken, saltRounds);
  }

  private async generateTokens(user: User): Promise<AuthResponseDto> {
    const payload: JwtPayload = {
      sub: user._id.toString(),
      email: user.email,
    };

    const jwtAccessSecret = this.configService.get<string>('JWT_ACCESS_SECRET');
    const jwtAccessExpiration = this.configService.get<string>(
      'JWT_ACCESS_EXPIRATION',
    );
    const jwtRefreshSecret = this.configService.get<string>(
      'JWT_REFRESH_SECRET',
    );
    const jwtRefreshExpiration = this.configService.get<string>(
      'JWT_REFRESH_EXPIRATION',
    );

    if (!jwtAccessSecret || !jwtAccessExpiration) {
      throw new Error('JWT access configuration is missing');
    }

    if (!jwtRefreshSecret || !jwtRefreshExpiration) {
      throw new Error('JWT refresh configuration is missing');
    }

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: jwtAccessSecret,
      expiresIn: jwtAccessExpiration as any, // Type: string but JWT expects number | StringValue
    });

    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: jwtRefreshSecret,
      expiresIn: jwtRefreshExpiration as any, // Type: string but JWT expects number | StringValue
    });

    // Hash and store refresh token in database
    const refreshTokenHash = await this.hashRefreshToken(refreshToken);
    await this.usersRepository.updateRefreshToken(
      user._id.toString(),
      refreshTokenHash,
    );

    return {
      accessToken,
      refreshToken,
    };
  }

  async signup(signupDto: SignupDto): Promise<AuthResponseDto> {
    const { email, password, ...rest } = signupDto;

    // Check if user already exists
    const existingUser = await this.usersRepository.findByEmail(email);
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    // Hash password
    const hashedPassword = await this.hashPassword(password);

    // Create new user with password
    const createUserData: CreateUserWithPasswordDto = {
      email,
      password: hashedPassword,
      ...rest,
    };

    const newUser = await this.usersRepository.createWithPassword(
      createUserData,
    );

    // Generate tokens
    return this.generateTokens(newUser);
  }

  async login(loginDto: LoginDto): Promise<AuthResponseDto> {
    const { email, password } = loginDto;

    // Find user by email
    const user = await this.usersRepository.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Validate password
    const isPasswordValid = await this.validatePassword(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if user is active
    if (!user.isActive) {
      throw new UnauthorizedException('User account is inactive');
    }

    // Generate tokens
    return this.generateTokens(user);
  }

  async refreshToken(refreshTokenDto: RefreshTokenDto): Promise<AuthResponseDto> {
    const { refreshToken } = refreshTokenDto;

    try {
      // Verify refresh token
      const payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      });

      // Get user with refresh token hash
      const user = await this.usersRepository.findByIdWithRefreshToken(
        payload.sub,
      );

      if (!user) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      if (!user.isActive) {
        throw new UnauthorizedException('User account is inactive');
      }

      if (!user.refreshTokenHash) {
        throw new UnauthorizedException('Refresh token has been revoked');
      }

      // Verify refresh token hash matches stored hash
      const isRefreshTokenValid = await bcrypt.compare(
        refreshToken,
        user.refreshTokenHash,
      );

      if (!isRefreshTokenValid) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Generate new tokens (refresh token rotation)
      return this.generateTokens(user);
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async logout(userId: string): Promise<void> {
    // Remove refresh token from database
    await this.usersRepository.updateRefreshToken(userId, null);
  }

  async getCurrentUser(
    userId: string,
  ): Promise<Omit<User, 'password' | 'refreshTokenHash'>> {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('User account is inactive');
    }

    // Return user without sensitive fields using instanceToPlain pattern
    return user as unknown as Omit<User, 'password' | 'refreshTokenHash'>;
  }
}
