// swift-tools-version: 5.10

import PackageDescription

let package = Package(
    name: "TDContentUI",
    platforms: [.iOS(.v12)],
    products: [
        .library(name: "TDContentUI", targets: ["TDContentUI"])
    ],
    targets: [
        .binaryTarget(
            name: "TDContentUI",
            path: "TDContentUI/Classes/TDContentUI.xcframework"
        )
    ]
)
