declare module "*.js?raw" {
  const text: string;
  export default text;
}
declare module "*.woff2?inline" {
  const url: string;
  export default url;
}
