export type RateSectionId = 'bar' | 'packages' | 'planner' | 'restrictions' | 'deals' | 'activity';

/** One screen inside a section; a section with several switches between them with tabs. */
export type RateViewId =
  | 'bar'
  | 'yearly'
  | 'packages'
  | 'plans'
  | 'seasonality'
  | 'restrictions'
  | 'mapping'
  | 'bulk'
  | 'deals'
  | 'history';

export interface CalendarDate {
  iso: string;
  day: string;
  month: string;
  weekday: string;
  isWeekend: boolean;
}

/** An OTA shown on Channel mapping, which stays on sample data until the Channel Manager is on the server. */
export interface DistributionChannel {
  id: string;
  name: string;
  abbreviation: string;
  color: string;
  description: string;
  lastSync: string;
}
