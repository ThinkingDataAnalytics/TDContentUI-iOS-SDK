Pod::Spec.new do |s|
  s.name = 'TDContentUI'
  s.version = '1.0.0'
  s.summary = 'ThinkingData iOS SDK for Multiverse in-app messages.'
  s.homepage = 'https://github.com/ThinkingDataAnalytics/TDContentUI-iOS-SDK'
  s.author = 'ThinkingData'
  s.license = { :type => 'Apache-2.0', :file => 'LICENSE' }
  s.source = { :git => "#{s.homepage}.git", :tag => "v#{s.version}" }
  s.ios.deployment_target = '12.0'
  s.vendored_frameworks = 'TDContentUI/Classes/TDContentUI.xcframework'
end
