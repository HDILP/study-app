package com.studyapp.legacy.core;

public final class TestMain {
    public static void main(String[] args) throws Exception {
        if (args.length < 3) {
            System.err.println("usage: TestMain <vectors-dir> <schema.sql> <out-dir>");
            System.exit(2);
        }
        String vectorsDir = args[0];
        String schemaPath = args[1];
        String outDir = args[2];
        int failures = 0;
        failures += JsonTest.run();
        failures += TimestampTest.run();
        failures += SchemaTest.run(schemaPath);
        failures += ConformancePackTest.run(vectorsDir);
        failures += ConformanceStateTest.run(vectorsDir);
        failures += ExportRoundTripTest.run(vectorsDir, outDir);
        failures += LegacyScheduleTest.run();
        failures += ReviewCardTest.run();
        failures += LegacyReviewExportTest.run(vectorsDir, outDir);
        failures += LegacyWalkTest.run(vectorsDir, outDir);
        failures += LegacyMainViewTest.run();
        failures += WalkPositionRoundTripTest.run();
        if (failures > 0) {
            System.out.println("FAILURES: " + failures);
            System.exit(1);
        }
        System.out.println("ALL JAVA TESTS PASSED");
    }
}
