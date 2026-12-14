package local.lean.contentfilter;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;
public final class Rules extends ContentProvider {
    private File list;
    @Override public boolean onCreate(){
        File dir=getContext().getFilesDir();
        list=new File(dir,"filters-"+getContext().getApplicationInfo().sourceDir.hashCode()+".txt");
        return true;
    }
    @Override public synchronized ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        if(!"r".equals(mode))throw new FileNotFoundException("Read only");
        if(!list.isFile()){
            File tmp=new File(list.getParentFile(),"pending");
            try(InputStream in=getContext().getAssets().open("filters.txt"); OutputStream out=new FileOutputStream(tmp)){
                byte[] buf=new byte[16384];int n;
                while((n=in.read(buf))!=-1)out.write(buf,0,n);
            }catch(IOException e){throw new FileNotFoundException("Rules unavailable");}
            if(!tmp.renameTo(list))throw new FileNotFoundException("Cannot publish rules");
        }
        return ParcelFileDescriptor.open(list,ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public String getType(Uri u){return "text/plain";}
    @Override public Cursor query(Uri u,String[] p,String s,String[] a,String o){return null;}
    @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
    @Override public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
}
