/** Error with a message that is safe to show to the user, plus an HTTP status. */
export class MulkiyaExtractionError extends Error {
  constructor(
    message: string,
    public readonly status: number = 500,
  ) {
    super(message);
  }
}

export type CardImage = {
  /** Base64 data without the "data:...;base64," prefix */
  base64: string;
  /** A photo of one side, or the Ministry of Interior PDF (both sides on one page). */
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
};
