class PdfViewerController < ApplicationController
  layout false
  skip_before_action :verify_authenticity_token, only: %i[save_pins upload_pdf]

  def index
  end

  # ブース情報を DB から読み込む
  def load_booths
    booths = BoothInfo.all.map do |b|
      {
        boothNumber: b.booth_number,
        circleName:  b.circle_name,
        url:         b.url,
        pinX:        b.pin_x,
        pinY:        b.pin_y,
        pinPage:     b.pin_page,
        pinScale:    b.pin_scale
      }
    end
    render json: { success: true, data: booths }
  rescue => e
    render json: { success: false, error: e.message }
  end

  # ブース情報をスクレイピングして DB に保存
  def fetch_booths
    target_gm = params[:targetGm] || "2025a"
    scraper = GameMarketScraperService.new
    booths_data = scraper.scrape_all_booths(target_gm)

    BoothInfo.destroy_all
    booths_data.each do |d|
      BoothInfo.create!(
        booth_number: d[:booth_number],
        circle_name:  d[:circle_name],
        url:          d[:url]
      )
    end

    booths = BoothInfo.all.map do |b|
      {
        boothNumber: b.booth_number,
        circleName:  b.circle_name,
        url:         b.url,
        pinX:        b.pin_x,
        pinY:        b.pin_y,
        pinPage:     b.pin_page,
        pinScale:    b.pin_scale
      }
    end
    render json: { success: true, data: booths }
  rescue => e
    render json: { success: false, error: e.message }
  end

  # ピン座標を保存
  def save_pins
    booths_params = params[:_json] || params[:booths] || []
    booths_params.each do |bp|
      booth = BoothInfo.find_by(booth_number: bp[:boothNumber])
      next unless booth

      booth.update!(
        pin_x:     bp[:pinX],
        pin_y:     bp[:pinY],
        pin_page:  bp[:pinPage],
        pin_scale: bp[:pinScale]
      )
    end
    render json: { success: true }
  rescue => e
    render json: { success: false, error: e.message }
  end

  # PDF ファイルをアップロード
  def upload_pdf
    uploaded_file = params[:pdfFile]

    if uploaded_file.nil? || uploaded_file.size == 0
      return render json: { success: false, error: "ファイルが選択されていません" }
    end

    unless uploaded_file.content_type == "application/pdf"
      return render json: { success: false, error: "PDFファイルを選択してください" }
    end

    data_dir = Rails.root.join("public", "data")
    FileUtils.mkdir_p(data_dir)
    pdf_path = data_dir.join("uploaded_map.pdf")
    File.binwrite(pdf_path, uploaded_file.read)

    render json: { success: true, message: "PDFをアップロードしました" }
  rescue => e
    render json: { success: false, error: e.message }
  end

  # アップロード済み PDF を返す
  def get_pdf
    pdf_path = Rails.root.join("public", "data", "uploaded_map.pdf")
    if File.exist?(pdf_path)
      send_file pdf_path, type: "application/pdf", disposition: "inline"
    else
      head :not_found
    end
  rescue => e
    render plain: e.message, status: :internal_server_error
  end

  # PDF の存在確認
  def check_pdf_exists
    pdf_path = Rails.root.join("public", "data", "uploaded_map.pdf")
    render json: { exists: File.exist?(pdf_path) }
  end
end
