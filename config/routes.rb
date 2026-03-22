Rails.application.routes.draw do
  root "pdf_viewer#index"

  # PdfViewer routes
  get  "pdf_viewer/load_booths",    to: "pdf_viewer#load_booths"
  get  "pdf_viewer/fetch_booths",   to: "pdf_viewer#fetch_booths"
  post "pdf_viewer/save_pins",      to: "pdf_viewer#save_pins"
  post "pdf_viewer/upload_pdf",     to: "pdf_viewer#upload_pdf"
  get  "pdf_viewer/get_pdf",        to: "pdf_viewer#get_pdf"
  get  "pdf_viewer/check_pdf_exists", to: "pdf_viewer#check_pdf_exists"

  get "up" => "rails/health#show", as: :rails_health_check
end
