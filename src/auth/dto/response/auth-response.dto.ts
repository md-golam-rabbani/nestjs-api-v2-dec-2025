import { Exclude, Expose } from 'class-transformer';
import { UserResponseDto } from '../../../users/dto/response/user-response.dto';

@Exclude()
export class AuthResponseDto {
  @Expose()
  accessToken: string;

  @Expose()
  refreshToken: string;

  @Expose()
  user: UserResponseDto;
}
