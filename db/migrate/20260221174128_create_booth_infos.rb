class CreateBoothInfos < ActiveRecord::Migration[8.1]
  def change
    create_table :booth_infos do |t|
      t.string :booth_number
      t.string :circle_name
      t.string :url
      t.float :pin_x
      t.float :pin_y
      t.integer :pin_page
      t.float :pin_scale

      t.timestamps
    end
  end
end
