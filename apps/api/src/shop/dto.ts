import { IsString, MaxLength } from 'class-validator';

export class ShopItemDto {
  @IsString()
  @MaxLength(64)
  itemId: string;
}
