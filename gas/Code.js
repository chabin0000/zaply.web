function doGet() {
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("ZAPLY")
    .addMetaTag("viewport", "width=device-width, initial-scale=1.0")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
