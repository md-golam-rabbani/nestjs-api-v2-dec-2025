import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { MongoRepository } from 'typeorm';
import { ObjectId } from 'mongodb';
import * as bcrypt from 'bcrypt';
import { instanceToPlain } from 'class-transformer';
import { User } from '../users/entities/user.entity';
import { SignupDto } from './dto/request/signup.dto';
import { LoginDto } from './dto/request/login.dto';
import { RefreshTokenDto } from './dto/request/refresh-token.dto';

export interface JwtPayload {
  sub: string;
  email: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface SignupResponse {
  _id: string;
  firstName: string;
  lastName?: string;
  email: string;
  phone: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private userRepository: MongoRepository<User>,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  async signup(signupDto: SignupDto): Promise<SignupResponse> {
    const { email, password, ...rest } = signupDto;

    console.log(signupDto, `signupDto`);

    // Check if user already exists
    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create new user
    const user = this.userRepository.create({
      ...rest,
      email,
      password: hashedPassword,
    });

    const savedUser = await this.userRepository.save(user);

    // Use class-transformer to exclude password and refreshToken
    return instanceToPlain(savedUser) as SignupResponse;
  }

  async login(loginDto: LoginDto): Promise<Tokens> {
    const { email, password } = loginDto;

    // Find user by email
    const user = await this.userRepository.findOne({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Compare password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Generate tokens
    const tokens = await this.generateTokens(user._id.toString(), user.email);

    // Hash refresh token and store in DB
    const hashedRefreshToken = await bcrypt.hash(tokens.refreshToken, 10);

    await this.userRepository.updateOne(
      { _id: new ObjectId(user._id) },
      { $set: { refreshToken: hashedRefreshToken } },
    );

    return tokens;
  }

  async refreshToken(refreshTokenDto: RefreshTokenDto): Promise<Tokens> {
    const { refreshToken } = refreshTokenDto;

    try {
      // Verify refresh token
      const payload = await this.jwtService.verifyAsync<JwtPayload>(
        refreshToken,
        {
          secret: this.configService.get<string>('JWT_REFRESH_SECRET') ?? '',
        },
      );

      // Find user
      const user = await this.userRepository.findOne({
        where: { _id: new ObjectId(payload.sub) },
      });

      if (!user || !user.refreshToken) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Compare provided refresh token with stored hashed refresh token
      const isRefreshTokenValid = await bcrypt.compare(
        refreshToken,
        user.refreshToken,
      );

      if (!isRefreshTokenValid) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Generate new tokens
      const tokens = await this.generateTokens(user._id.toString(), user.email);

      // Hash new refresh token and update in DB (rotate refresh token)
      const hashedRefreshToken = await bcrypt.hash(tokens.refreshToken, 10);

      await this.userRepository.updateOne(
        { _id: new ObjectId(user._id) },
        { $set: { refreshToken: hashedRefreshToken } },
      );

      return tokens;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async logout(userId: string): Promise<void> {
    await this.userRepository.updateOne(
      { _id: new ObjectId(userId) },
      { $set: { refreshToken: null } },
    );
  }

  private async generateTokens(userId: string, email: string): Promise<Tokens> {
    const payload: JwtPayload = {
      sub: userId,
      email,
    };

    const accessSecret =
      this.configService.get<string>('JWT_ACCESS_SECRET') ?? '';
    const refreshSecret =
      this.configService.get<string>('JWT_REFRESH_SECRET') ?? '';
    const accessExpiration =
      this.configService.get<string>('JWT_ACCESS_EXPIRATION') ?? '15m';
    const refreshExpiration =
      this.configService.get<string>('JWT_REFRESH_EXPIRATION') ?? '7d';

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: accessExpiration,
      } as any),
      this.jwtService.signAsync(payload, {
        secret: refreshSecret,
        expiresIn: refreshExpiration,
      } as any),
    ]);

    return {
      accessToken,
      refreshToken,
    };
  }
}
