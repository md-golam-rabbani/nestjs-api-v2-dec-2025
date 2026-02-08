import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SignupDto {
  @IsString()
  @IsNotEmpty({ message: 'First name is required' })
  @MinLength(1, { message: 'First name must be at least one character long' })
  @MaxLength(25, { message: 'First name must be at most 25 characters long' })
  firstName: string;

  @IsString()
  @IsOptional()
  @MaxLength(25, { message: 'Last name must be at most 25 characters long' })
  lastName?: string;

  @IsEmail({}, { message: 'Invalid email format' })
  @IsNotEmpty({ message: 'Email is required' })
  @MaxLength(100, { message: 'Email must be at most 100 characters long' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Phone is required' })
  @MaxLength(25, { message: 'Phone must be at most 25 characters long' })
  phone: string;

  @IsString()
  @IsNotEmpty({ message: 'Password is required' })
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  password: string;
}
