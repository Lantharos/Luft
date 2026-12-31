export type Clock = {
  timezone: string;
  automatic: boolean;
  canAutomatic: boolean;
};

export type Zone = {
  id: string;
  country: string | null;
};
