declare module 'html2pdf.js' {
  interface Html2PdfDocument {
    internal: {
      pageSize: {
        getWidth(): number;
        getHeight(): number;
      };
      getNumberOfPages(): number;
    };
    getNumberOfPages(): number;
    link(
      x: number,
      y: number,
      width: number,
      height: number,
      options: PdfLinkOptions
    ): void;
    setPage(page: number): Html2PdfDocument;
    insertPage(beforePage: number): Html2PdfDocument;
    setFont(fontName: string, fontStyle?: string): Html2PdfDocument;
    setFontSize(size: number): Html2PdfDocument;
    setTextColor(
      red: number,
      green: number,
      blue: number
    ): Html2PdfDocument;
    setDrawColor(red: number, green: number, blue: number): Html2PdfDocument;
    setFillColor(red: number, green: number, blue: number): Html2PdfDocument;
    setLineWidth(width: number): Html2PdfDocument;
    line(x1: number, y1: number, x2: number, y2: number): Html2PdfDocument;
    rect(x: number, y: number, w: number, h: number, style?: string): Html2PdfDocument;
    getTextWidth(text: string): number;
    splitTextToSize(text: string, maxWidth: number): string[];
    text(text: string | string[], x: number, y: number): Html2PdfDocument;
  }

  interface Html2PdfOptions {
    enableLinks?: boolean;
    margin?: number | number[];
    filename?: string;
    image?: {
      type?: string;
      quality?: number;
    };
    html2canvas?: Record<string, unknown>;
    jsPDF?: {
      unit?: string;
      format?: string;
      orientation?: 'portrait' | 'landscape';
    };
    pagebreak?: {
      mode?: string[];
      before?: string | string[];
      after?: string | string[];
      avoid?: string | string[];
    };
  }

  interface PdfLinkOptions {
    url?: string;
    pageNumber?: number;
    top?: number;
  }

  interface Html2PdfWorker {
    from(element: HTMLElement | string): Html2PdfWorker;
    set(options: Html2PdfOptions): Html2PdfWorker;
    toPdf(): Html2PdfWorker;
    toImg(): Html2PdfWorker;
    toCanvas(): Html2PdfWorker;
    toContainer(): Html2PdfWorker;
    get(name: 'pdf'): Html2PdfWorker;
    get(name: 'container'): Html2PdfWorker;
    then(callback: (pdf: Html2PdfDocument) => void): Html2PdfWorker;
    then(callback: (container: HTMLElement) => void): Html2PdfWorker;
    save(filename?: string): Promise<void>;
    output(type: string, options?: Record<string, unknown>): unknown;
    outputPdf(type: 'blob', options?: Record<string, unknown>): Promise<Blob>;
    outputPdf(type: string, options?: Record<string, unknown>): Promise<unknown>;
  }

  function html2pdf(): Html2PdfWorker;
  function html2pdf(element: HTMLElement | string, options?: Html2PdfOptions): Html2PdfWorker;

  export default html2pdf;
}
