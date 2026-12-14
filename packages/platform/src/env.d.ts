/**
 * The only host APIs the platform may use. Browsers, Node, and Workers all
 * provide them; declaring just these keeps DOM, Node, and Worker APIs out.
 */
declare const crypto: {
  getRandomValues<T extends Uint8Array>(array: T): T;
};
declare function btoa(data: string): string;
declare function atob(data: string): string;
