import {
  IsBoolean,
  IsDateString,
  Matches,
  IsEnum,
  IsNumber,
  IsPositive,
  Min,
  ValidateIf,
} from 'class-validator';
import { Exercise } from '../activities/activity.types';
import { GoalCategory, GoalFocus, GoalMetric } from './goal.types';

export class GoalOptionsDto {
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsNumber()
  @Min(0)
  weightKg?: number | null;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(GoalFocus)
  focus?: GoalFocus;

  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsEnum(Exercise)
  exercise?: Exercise | null;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}

export class CreateGoalDto extends GoalOptionsDto {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate: string;

  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate: string;

  @IsEnum(GoalCategory)
  category: GoalCategory;

  @IsEnum(GoalMetric)
  metric: GoalMetric;

  @IsNumber()
  @IsPositive()
  target: number;
}

export class UpdateGoalDto extends GoalOptionsDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate?: string;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(GoalCategory)
  category?: GoalCategory;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(GoalMetric)
  metric?: GoalMetric;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsNumber()
  @IsPositive()
  target?: number;
}
