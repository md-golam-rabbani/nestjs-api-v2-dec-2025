import { Controller, Post, Body, Get, UseGuards, ValidationPipe } from '@nestjs/common';
import { AuthService } from './auth.service';
import { SignupDto } from './dto/request/signup.dto';
import { LoginDto } from './dto/request/login.dto';
import { RefreshTokenDto } from './dto/request/refresh-token.dto';
import { AuthResponseDto } from './dto/response/auth-response.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /auth/signup
   * Register a new user and return access/refresh tokens
   */
  @Post('signup')
  async signup(
    @Body(new ValidationPipe({ transform: true })) signupDto: SignupDto,
  ): Promise<AuthResponseDto> {
    return this.authService.signup(signupDto);
  }

  /**
   * POST /auth/login
   * Authenticate user and return access/refresh tokens
   */
  @Post('login')
  async login(
    @Body(new ValidationPipe({ transform: true })) loginDto: LoginDto,
  ): Promise<AuthResponseDto> {
    return this.authService.login(loginDto);
  }

  /**
   * POST /auth/refresh-token
   * Exchange a valid refresh token for new access/refresh tokens
   * Implements refresh token rotation for security
   */
  @Post('refresh-token')
  async refreshToken(
    @Body(new ValidationPipe({ transform: true }))
    refreshTokenDto: RefreshTokenDto,
  ): Promise<AuthResponseDto> {
    return this.authService.refreshToken(refreshTokenDto);
  }

  /**
   * POST /auth/logout
   * Invalidate the current refresh token
   */
  @Post('logout')
  @UseGuards(JwtAuthGuard)
  async logout(@CurrentUser() user: User): Promise<{ message: string }> {
    await this.authService.logout(user._id.toString());
    return { message: 'Logged out successfully' };
  }

  /**
   * GET /auth/me
   * Get current authenticated user profile
   */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getCurrentUser(
    @CurrentUser() user: User,
  ): Promise<Omit<User, 'password' | 'refreshTokenHash'>> {
    return this.authService.getCurrentUser(user._id.toString());
  }
}
