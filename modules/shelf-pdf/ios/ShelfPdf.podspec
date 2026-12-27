Pod::Spec.new do |s|
  s.name           = 'ShelfPdf'
  s.version        = '1.0.0'
  s.summary        = 'Reads PDF pages for ShelfHub'
  s.description    = 'Counts and renders the pages of a local PDF with the system renderer'
  s.author         = 'ShelfHub'
  s.homepage       = 'https://shelfhub.in'
  s.platforms      = {
    :ios => '16.4',
    :tvos => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
