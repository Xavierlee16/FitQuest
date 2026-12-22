import { POSTGRES_INT_MAX, MAX_DISTANCE_KM } from '../../common/numeric-limits';
import { Exercise } from '../activity.types';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  Min,
  Max,
  ArrayNotEmpty,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class ActivitySetGroupDto {
  @IsInt()
  @Max(Number.MAX_SAFE_INTEGER)
  @IsPositive()
  setCount: number;

  @IsInt()
  @Max(Number.MAX_SAFE_INTEGER)
  @IsPositive()
  reps: number;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsNumber()
  @Min(0)
  weightKg?: number;
}

export class WorkoutExerciseDto {
  @IsEnum(Exercise)
  exercise: Exercise;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ActivitySetGroupDto)
  setGroups: ActivitySetGroupDto[];
}

export class ActivityMetricsDto {
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => WorkoutExerciseDto)
  exercises?: WorkoutExerciseDto[] | null;

  @IsOptional()
  @IsInt()
  @Max(Number.MAX_SAFE_INTEGER)
  @IsPositive()
  durationSeconds?: number | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_DISTANCE_KM)
  distanceKm?: number | null;

  @IsOptional()
  @IsInt()
  @Max(Number.MAX_SAFE_INTEGER)
  @IsPositive()
  @Max(POSTGRES_INT_MAX)
  steps?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ActivitySetGroupDto)
  setGroups?: ActivitySetGroupDto[] | null;

  @IsOptional()
  @IsString()
  notes?: string | null;
}
