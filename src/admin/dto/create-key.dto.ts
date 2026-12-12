import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class CreateKeyDto {

  @IsBoolean()
  @IsOptional()
  customAmount?: boolean;

  @IsInt({ message: 'La quantité doit être un nombre entier.'})
  @Min(1, {  message: 'La quantité minimale est de 1.'})
  @Max(500, {  message: 'La quantité maximale est de 500.'})
  quantity?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  expiresInDays?: number;
}