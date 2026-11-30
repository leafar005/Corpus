class HarnessIoAdapter {
  Future<String> createTempDir() async => '/tmp/corpus_web_test';

  String get defaultTempPath => '/tmp/corpus_web_test';

  void installMockHttpOverrides() {}

  void restoreHttpOverrides() {}

  Future<void> deleteTempDir() async {}
}
