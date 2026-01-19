// Environment variable entry
export interface EnvVar {
  key: string;
  value: string;
}

// Environment scheme
export interface EnvScheme {
  name: string;
  vars: Record<string, string>;
}

// All schemes data structure
export interface AllSchemes {
  schemes: Record<string, Record<string, string>>;
}
