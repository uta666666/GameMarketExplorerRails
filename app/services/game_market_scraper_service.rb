require "nokogiri"
require "net/http"
require "uri"

class GameMarketScraperService
  BASE_URL = "https://gamemarket.jp"

  def initialize
    @user_agent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
  end

  def scrape_all_booths(target_gm = "2025a")
    all_booths = []
    total_pages = get_total_pages(target_gm)
    Rails.logger.info "スクレイピング開始: #{total_pages}ページ"

    (1..total_pages).each do |page|
      booths = scrape_page(target_gm, page)
      all_booths.concat(booths)
      sleep(0.5)
    end

    all_booths
  end

  private

  def get_total_pages(target_gm)
    url = "#{BASE_URL}/booth/?target_gm=#{target_gm}"
    doc = fetch_document(url)
    return 1 if doc.nil?

    page_links = doc.css("nav.pagination a[href*='page=']")
    return 1 if page_links.empty?

    max_page = 1
    page_links.each do |link|
      if (m = link["href"].match(/page=(\d+)/))
        max_page = [ max_page, m[1].to_i ].max
      end
    end
    max_page
  rescue => e
    Rails.logger.error "get_total_pages error: #{e.message}"
    1
  end

  def scrape_page(target_gm, page)
    booths = []
    url = page == 1 ?
      "#{BASE_URL}/booth/?target_gm=#{target_gm}" :
      "#{BASE_URL}/booth/?target_gm=#{target_gm}&page=#{page}"

    doc = fetch_document(url)
    return booths if doc.nil?

    # ブース番号付きのリンクを取得
    booth_links = doc.css("a[href*='/booth/']")
    booth_links.each do |link|
      circle_name = link["title"].to_s.strip
      next if circle_name.empty?

      booth_num_node = link.at_css("dd.booth-num span")
      booth_number   = booth_num_node ? booth_num_node.text.strip : ""

      booths << {
        url:          BASE_URL + link["href"],
        circle_name:  circle_name,
        booth_number: booth_number
      }
    end

    booths
  rescue => e
    Rails.logger.error "scrape_page #{page} error: #{e.message}"
    booths
  end

  def fetch_document(url)
    uri  = URI.parse(url)
    http = Net::HTTP.new(uri.host, uri.port)
    http.use_ssl = (uri.scheme == "https")
    http.open_timeout = 10
    http.read_timeout = 30

    req = Net::HTTP::Get.new(uri.request_uri)
    req["User-Agent"] = @user_agent

    res = http.request(req)
    Nokogiri::HTML(res.body)
  rescue => e
    Rails.logger.error "fetch_document error: #{url} - #{e.message}"
    nil
  end
end
