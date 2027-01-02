export const portfolioWorkspace = '033fe942-b8de-4298-9762-5f23550afbd9';
export const ranges = [7, 30, 90] as const;
export type Range = typeof ranges[number];
export type Counts = {label:string; value:number}[];
export type WebsiteReport = {
  days:Range;
  until:string;
  updated:string;
  visitors:number;
  sessions:number;
  views:number;
  seconds:number;
  daily:{date:string;visitors:number;views:number}[];
  sources:Counts; countries:Counts; devices:Counts; pages:Counts; events:Counts;
  projects:{slug:string;clicks:number;starts:number;completions:number;seconds:number}[] | null;
  realtime:{users:number;views:number;events:Counts} | null;
};

export type WebsiteSnapshot = {
  period:string; visitors:number; sessions:number; views:number; events:number;
  sources:Counts; pages:Counts; clicks:Counts; scrolls:number;
};
